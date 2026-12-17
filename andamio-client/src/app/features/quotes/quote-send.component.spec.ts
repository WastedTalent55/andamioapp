import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { DatePipe } from '@angular/common';
import { of } from 'rxjs';
import { BoardCardComponent } from '../../shared/cards/board-card/board-card.component';
import { ProjectBoardComponent } from '../board/project-board/project-board.component';
import { QuotePreviewComponent } from './quote-preview/quote-preview.component';
import { QuotePdf } from './quote-pdf';

describe('Quote delivery confirmation', () => {
  let http: HttpTestingController;
  let open: jasmine.Spy;
  let save: jasmine.Spy;
  let generate: jasmine.Spy;
  const quote = {quote_id: 17, quote_folio: 24, version_number: 2, is_current: 1,
    phone: '55 1234 5678', customer_name: 'Prueba & Cía', quote_status: 'borrador',
    created_at: '2026-12-19T11:00:00', sent_at: null};
  const request = (path: string) => http.expectOne(r => r.url.endsWith(path));
  const patch = () => request('/quotes/17/status');
  const click = (root: HTMLElement, selector: string) => root.querySelector<HTMLButtonElement>(selector)!.click();
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, BoardCardComponent, ProjectBoardComponent, QuotePreviewComponent],
      providers: [provideRouter([]), {provide: ActivatedRoute, useValue: {paramMap: of(convertToParamMap({id: '17'}))}}]
    });
    open = spyOn(window, 'open').and.returnValue({} as Window);
    save = jasmine.createSpy('save').and.resolveTo();
    generate = spyOn(QuotePdf.prototype, 'generatePDF').and.returnValue({save} as any);
    spyOn(window, 'alert');
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  async function finishPdf(version = 2) {
    request('/quotes/17').flush({success: true, data: {...quote, version_number: version, status: 'borrador', items: []}});
    request('/tenants/config').flush({success: true, data: [{company_name: 'Empresa'}]});
    await new Promise(resolve => setTimeout(resolve, 0));
  }

  function card(changes = {}) {
    const fixture = TestBed.createComponent(BoardCardComponent);
    fixture.componentInstance.type = 'quoting';
    fixture.componentInstance.data = {...quote, ...changes};
    fixture.detectChanges();
    return fixture;
  }

  it('sends from the board only after confirmation and refreshes the saved timestamp', async () => {
    const fixture = TestBed.createComponent(ProjectBoardComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const summary = (row: object) => request('/board/summary').flush({success: true,
      data: {evaluations: [], quoting: [row], active: [], finished: []}});
    summary({...quote});
    fixture.detectChanges();
    expect(root.textContent).toContain('COTIZACIÓN #024 · v2');
    expect(root.textContent).toContain('Creada: 19 Dec 2026');
    click(root, '.send-quote');
    const url = new URL(open.calls.first().args[0]);
    expect(url.origin + url.pathname).toBe('https://wa.me/525512345678');
    expect(url.searchParams.get('text')).toContain('Prueba & Cía');
    expect(url.searchParams.get('text')).toContain('#24 · v2');
    expect(url.searchParams.get('text')).not.toContain('adjunto');
    expect(root.querySelector('dialog')!.open).toBeFalse();
    await finishPdf();
    fixture.detectChanges();
    expect(root.querySelector('dialog')!.open).toBeTrue();
    expect(root.querySelector('dialog')!.textContent).toContain('Se solicitó');
    expect(root.querySelectorAll('dialog button').length).toBe(2);
    http.expectNone(r => r.method === 'PATCH');
    click(root, '.confirm');
    click(root, '.confirm');
    const req = patch();
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({status: 'enviada', version_number: 2});
    expect(root.textContent).toContain('Creada:');
    req.flush({success: true});
    const sent = '2026-12-21T01:05:00.000Z';
    summary({...quote, quote_status: 'enviada', sent_at: sent});
    fixture.detectChanges();
    expect(root.textContent).toContain('Enviada: ' + new DatePipe('en-US').transform(sent, 'dd MMM yyyy'));
    expect(root.querySelector('.send-quote')).toBeNull();
    expect(root.querySelector('.quote-actions .primary')!.textContent).toContain('Cotización aceptada');
  });

  for (const method of ['cancel', 'escape', 'close']) {
    it('keeps the draft on ' + method, async () => {
      const f = card();
      const root = f.nativeElement;
      click(root, '.send-quote');
      await finishPdf();
      f.detectChanges();
      const dialog: HTMLDialogElement = root.querySelector('dialog');
      if (method === 'cancel') click(root, 'dialog footer button');
      if (method === 'escape') dialog.dispatchEvent(new Event('cancel', {cancelable: true}));
      if (method === 'close') dialog.close();
      expect(dialog.open).toBeFalse();
      expect(f.componentInstance.data.quote_status).toBe('borrador');
    });
  }

  it('opens WhatsApp synchronously and requests a single PDF before asking', async () => {
    const f = card();
    const root = f.nativeElement;
    click(root, '.send-quote');
    expect(open).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
    click(root, '.send-quote');
    await finishPdf();
    f.detectChanges();
    expect(open).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledOnceWith('Cotizacion_24.pdf', {returnPromise: true});
    expect(root.querySelector('dialog').open).toBeTrue();
    expect(root.querySelector('.retry')).toBeNull();
  });

  for (const failure of ['generation', 'save', 'http']) {
    it('offers a manual retry after ' + failure + ' without reopening WhatsApp', async () => {
      const f = card();
      if (failure === 'generation') generate.and.throwError('PDF');
      if (failure === 'save') save.and.rejectWith(new Error('save'));
      click(f.nativeElement, '.send-quote');
      if (failure === 'http') {
        request('/tenants/config').flush({success: true, data: [{}]});
        request('/quotes/17').flush({}, {status: 500, statusText: 'Error'});
        await Promise.resolve();
      } else {
        await finishPdf();
      }
      await f.whenStable();
      f.detectChanges();
      expect(f.nativeElement.querySelector('dialog').open).toBeTrue();
      expect(f.nativeElement.querySelector('[role=alert]').textContent).toContain('No se pudo');
      generate.and.returnValue({save});
      save.and.resolveTo();
      save.calls.reset();
      click(f.nativeElement, '.retry');
      await finishPdf();
      f.detectChanges();
      expect(save).toHaveBeenCalledTimes(1);
      expect(open).toHaveBeenCalledTimes(1);
      expect(f.nativeElement.querySelector('.retry')).toBeNull();
    });
  }

  it('blocks a changed draft before generating or confirming', async () => {
    const f = card();
    click(f.nativeElement, '.send-quote');
    await finishPdf(3);
    f.detectChanges();
    expect(save).not.toHaveBeenCalled();
    expect(f.nativeElement.querySelector('.confirm').disabled).toBeTrue();
  });

  it('keeps the draft on failure and allows a retry', async () => {
    const f = card();
    click(f.nativeElement, '.send-quote');
    await finishPdf();
    f.detectChanges();
    click(f.nativeElement, '.confirm');
    patch().flush({}, {status: 500, statusText: 'Error'});
    f.detectChanges();
    expect(f.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    expect(f.componentInstance.data.quote_status).toBe('borrador');
    click(f.nativeElement, '.confirm');
    patch().flush({success: false});
    expect(f.componentInstance.data.quote_status).toBe('borrador');
  });

  it('rejects missing and malformed phones and blocked windows', () => {
    for (const phone of [null, '', '123', '0000000000', 'abc5512345678']) {
      click(card({phone}).nativeElement, '.send-quote');
    }
    expect(open).not.toHaveBeenCalled();
    open.and.returnValue(null);
    const root = card().nativeElement;
    click(root, '.send-quote');
    expect(root.querySelector('dialog').open).toBeFalse();
    expect(window.alert).toHaveBeenCalled();
  });

  it('hides delivery for historical, accepted and legacy sent quotes', () => {
    for (const changes of [{is_current: 0}, {quote_status: 'aceptada'}, {quote_status: 'enviada'}]) {
      const root = card(changes).nativeElement;
      expect(root.querySelector('.send-quote')).toBeNull();
      if (changes.quote_status === 'enviada') {
        expect(root.textContent).toContain('Fecha de envío no registrada');
        expect(root.textContent).not.toContain('19 Dec');
      }
    }
  });

  it('wraps the header and keeps controls within narrow and wide cards', () => {
    const root = card().nativeElement as HTMLElement;
    root.style.display = 'block';
    for (const width of [280, 360, 560]) {
      root.style.width = width + 'px';
      for (const selector of ['.quote-header', '.quote-icon-actions', '.send-quote']) {
        const el = root.querySelector<HTMLElement>(selector)!;
        expect(el.clientWidth).toBeGreaterThan(0);
        expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth + 1);
      }
    }
  });

  it('uses the same confirmation from preview and reloads the current version', async () => {
    const f = TestBed.createComponent(QuotePreviewComponent);
    spyOn(f.componentInstance, 'downloadPDF').and.callThrough();
    f.detectChanges();
    request('/tenants/config').flush({success: true, data: [{company_name: 'Empresa'}]});
    const load = (status: string) => {
      request('/quotes/17').flush({success: true, data: {...quote, status, items: [], total_amount: 100}});
      request('/quotes/17/history').flush({success: true, data: []});
      f.detectChanges();
    };
    load('borrador');
    click(f.nativeElement, '[title="Enviar por WhatsApp"]');
    expect(open).toHaveBeenCalledTimes(1);
    await f.whenStable();
    f.detectChanges();
    expect(f.componentInstance.downloadPDF).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledOnceWith('Cotizacion_24.pdf', {returnPromise: true});
    expect(f.nativeElement.querySelector('dialog').open).toBeTrue();
    click(f.nativeElement, 'dialog footer button');
    http.expectNone(r => r.method === 'PATCH');
    click(f.nativeElement, '[title="Marcar como enviada"]');
    expect(save).toHaveBeenCalledTimes(1);
    click(f.nativeElement, '.confirm');
    patch().flush({success: true});
    load('enviada');
    expect(f.componentInstance.quoteData?.status).toBe('enviada');
  });
});
