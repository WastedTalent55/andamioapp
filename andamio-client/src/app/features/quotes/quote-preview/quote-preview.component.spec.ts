import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, convertToParamMap, Router} from '@angular/router';
import {BehaviorSubject, Subject, of} from 'rxjs';
import {QuoteAcceptanceService} from '../../../core/services/quote-acceptance.service';
import { QuotePdf } from '../quote-pdf';
import jsPDF from 'jspdf';
import {QuotePreviewComponent} from './quote-preview.component';
import {QuoteService} from '../../../core/services/quote.service';
import {TenantService} from '../../../core/services/tenant.service';

describe('QuotePreview special conditions and PDF', () => {
  let fixture: ComponentFixture<QuotePreviewComponent>;
  let component: QuotePreviewComponent;

  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const quote: any = {quote_id: 9, is_current: 1, customer_id: 1, evaluation_id: null, quote_folio: 9, version_number: 1,
    status: 'borrador', total_amount: 100, evaluation_discount: 0, delivery_time: 3, phone: '5512345678',
    special_conditions: 'Acuerdo ñ\nEntrega especial', items: [{type: 'material', description: 'Material', unit_price: 50, quantity: 2, unit: 'pza'}]};
  beforeEach(async () => {
    params = new BehaviorSubject(convertToParamMap({id: '9'}));
    await TestBed.configureTestingModule({imports: [QuotePreviewComponent], providers: [
      {provide: ActivatedRoute, useValue: {paramMap: params}},
      {provide: QuoteAcceptanceService, useValue: {accept: () => of({outcome: 'updated', projectId: 8})}},
      {provide: Router, useValue: {navigate: jasmine.createSpy()}},
      {provide: QuoteService, useValue: {getQuoteById: () => of({success: true, data: {...quote}}), getQuoteHistory: () => of({success: true, data: []})}},
      {provide: TenantService, useValue: {getMyTenantConfig: () => of({success: true, data: [{company_name: 'Ficticio', terms_conditions: 'Generales vigentes'}]})}}
    ]}).compileComponents();
    fixture = TestBed.createComponent(QuotePreviewComponent); component = fixture.componentInstance; fixture.detectChanges();
  });
  it('shows two separate plain text blocks, never user HTML', () => {
    component.quoteData!.special_conditions = '<img src=x onerror=alert(1)>\nAcuerdo'; fixture.detectChanges();
    const sections = fixture.nativeElement.querySelectorAll('.terms-section'); expect(sections.length).toBe(2);
    expect(sections[0].textContent).toContain('Generales vigentes'); expect(sections[1].textContent).toContain('<img src=x'); expect(sections[1].querySelector('img')).toBeNull();
  });
  it('omits the particulars for legacy NULL without hiding general terms', () => {
    component.quoteData!.special_conditions = null; fixture.detectChanges(); expect(fixture.nativeElement.querySelectorAll('.terms-section').length).toBe(1);
  });
  it('downloads short conditions and keeps financial calculations', () => {
    const doc: jsPDF = (component as any).generatePDF();
    expect(doc.getNumberOfPages()).toBe(1);
    spyOn(doc, 'save').and.returnValue(doc); spyOn<any>(component, 'generatePDF').and.returnValue(doc);
    component.downloadPDF(); expect(doc.save).toHaveBeenCalledWith('Cotizacion_9.pdf');
    expect(component.downPayment).toBe(50); expect(component.laborSubtotal + component.materialsSubtotal - component.evaluationDiscount).toBe(100);
  });
  it('applies the selected percentage to the stored final total after discount in preview and PDF', () => {
    const configuredQuote = {...quote, quote_id: 10, total_amount: 100, evaluation_discount: 25, down_payment_percent: 35,
      items: [{type: 'material', description: 'Material', unit_price: 125, quantity: 1, unit: 'pza'}]};
    spyOn(TestBed.inject(QuoteService) as any, 'getQuoteById')
      .and.returnValue(of({success: true, data: configuredQuote}));
    params.next(convertToParamMap({id: '10'})); fixture.detectChanges();
    expect(component.netTotal).toBe(100);
    expect(component.downPayment).toBe(35);
    expect(component.balanceDue).toBe(65);
    expect(fixture.nativeElement.textContent).toContain('35%');
    expect(fixture.nativeElement.textContent).toContain('$35.00');

    const currencySpy = spyOn<any>(QuotePdf.prototype, 'formatCurrency').and.callThrough();
    const generatedPdf: jsPDF = (component as any).generatePDF();
    expect(generatedPdf.getNumberOfPages()).toBeGreaterThan(0);
    expect(currencySpy).toHaveBeenCalledWith(35);
    expect(currencySpy).toHaveBeenCalledWith(65);
  });
  it('ignores late responses when the same preview switches versions', () => {
    const pending = new Subject<any>();
    const service = TestBed.inject(QuoteService);
    spyOn(service, 'getQuoteById').and.returnValues(pending, of({success:true, data:{...quote, quote_id:11, items:[], total_amount:0}}));
    spyOn(service, 'getQuoteHistory').and.returnValues(of({success:true, data:[]}), of({success:true, data:[{quote_id:11} as any]}));
    params.next(convertToParamMap({id: '10'}));
    params.next(convertToParamMap({id: '11'}));
    pending.next({success:true, data:quote});
    pending.complete();
    expect(component.quoteId).toBe('11');
    expect(component.quoteData?.quote_id).toBe(11);
    expect(component.materialItems).toEqual([]);
    expect(component.materialsSubtotal).toBe(0);
    expect(component.netTotal).toBe(0);
    expect(component.versionHistory[0].quote_id).toBe(11);
  });
  it('reloads items, totals and history on acceptance without changing the route', () => {
    const service = TestBed.inject(QuoteService);
    const read = spyOn(service, 'getQuoteById').and.returnValue(of({success:true, data:{
      ...quote, total_amount:180, evaluation_discount:20, down_payment_percent:25, status:'aceptada',
      items:[{type:'mano_de_obra', unit_price:100, quantity:2, description:'Trabajo nuevo'}]
    }}));
    const history = spyOn(service, 'getQuoteHistory').and.returnValue(of({success:true, data:[{status:'aceptada'} as any]}));
    component.markAsAccepted();
    expect(read).toHaveBeenCalledWith(9);
    expect(history).toHaveBeenCalledWith(9);
    expect(component.versionHistory[0].status).toBe('aceptada');
    expect(component.quoteData?.status).toBe('aceptada');
    expect(component.materialItems).toEqual([]);
    expect(component.laborSubtotal).toBe(200);
    expect(component.evaluationDiscount).toBe(20);
    expect(component.netTotal).toBe(180);
    expect(component.downPayment).toBe(45);
    expect(component.balanceDue).toBe(135);
  });
  it('opens a historical version, downloads its own PDF and returns to the current version', () => {
    const current = {quote_id: 9, version_number: 4, is_current: 1, status: 'aceptada', total_amount: 100, down_payment_percent: 50};
    const old = {quote_id: 5, version_number: 1, is_current: 0, status: 'enviada', total_amount: 240, down_payment_percent: 25};
    const service = TestBed.inject(QuoteService);
    spyOn(service, 'getQuoteHistory').and.returnValue(of({success: true, data: [current, old] as any}));
    spyOn(service, 'getQuoteById').and.callFake(id => of({success: true, data: id === 5
      ? {...quote, ...old, items: [{type:'material', description:'Partida original', quantity:2, unit_price:120, unit:'pza'}]}
      : {...quote, ...current}}));
    const router = TestBed.inject(Router);
    (router.navigate as jasmine.Spy).and.callFake((commands: any[]) => {
      params.next(convertToParamMap({id: String(commands[1])}));
      return Promise.resolve(true);
    });
    params.next(convertToParamMap({id: '10'}));
    params.next(convertToParamMap({id: '9'}));
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const rows = () => root.querySelectorAll<HTMLButtonElement>('.version-row');
    expect(rows()[0].textContent).toContain('Vigente');
    expect(rows()[1].textContent).toContain('$240.00');
    expect(rows()[1].textContent).toContain('25%');
    rows()[1].click();
    fixture.detectChanges();
    expect(router.navigate).toHaveBeenCalledWith(['/quotes/preview', 5], {replaceUrl: true});
    expect(root.querySelector('.history-notice')?.textContent).toContain('Solo lectura');
    expect(rows()[1].getAttribute('aria-current')).toBe('page');
    expect(rows()[0].getAttribute('aria-current')).toBeNull();
    expect(component.materialItems[0].description).toBe('Partida original');
    expect(component.netTotal).toBe(240);
    expect(component.downPayment).toBe(60);
    expect(root.querySelectorAll('.quick-actions button').length).toBe(1);
    expect(root.querySelector('.action-toolbar, .preview-toolbar')).toBeNull();
    const accept = spyOn(TestBed.inject(QuoteAcceptanceService), 'accept');
    const confirm = spyOn(window, 'confirm');
    const open = spyOn(window, 'open');
    component.editQuote();
    component.markAsAccepted();
    component.markAsRejected();
    component.markAsSent();
    component.sendWhatsApp();
    expect(accept).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledTimes(1);
    const pdf: jsPDF = (component as any).generatePDF();
    expect(pdf.getNumberOfPages()).toBeGreaterThan(0);
    spyOn(pdf, 'save').and.returnValue(pdf);
    spyOn<any>(component, 'generatePDF').and.returnValue(pdf);
    root.querySelector<HTMLButtonElement>('[title="Descargar PDF"]')!.click();
    expect(pdf.save).toHaveBeenCalledWith('Cotizacion_9_v1.pdf');
    root.querySelector<HTMLButtonElement>('.history-notice button')!.click();
    fixture.detectChanges();
    expect(component.quoteId).toBe('9');
    expect(component.netTotal).toBe(100);
    expect(root.querySelector('.history-notice')).toBeNull();
    expect(root.querySelector('[title="Editar cotización"]')).not.toBeNull();
  });
  it('paginates long general and particular conditions', () => {
    component.tenantConfig.terms_conditions = 'Generales de prueba ñ\n'.repeat(250);
    component.quoteData!.special_conditions = 'Particulares de prueba\n'.repeat(210);
    const doc: jsPDF = (component as any).generatePDF(); expect(doc.getNumberOfPages()).toBeGreaterThan(3);
  });
  it('WhatsApp opens the chat and downloads the same PDF', () => {
    const open = spyOn(window, 'open').and.returnValue({} as Window); const download = spyOn(component, 'downloadPDF'); component.sendWhatsApp(); expect(download).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(jasmine.stringMatching(/^https:\/\/wa.me\//), '_blank');
  });
});
