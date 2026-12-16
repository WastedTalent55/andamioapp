import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { QuoteAcceptanceService } from './quote-acceptance.service';
import { TenantService } from './tenant.service';
import { QuoteService } from './quote.service';
import { BoardCardComponent } from '../../shared/cards/board-card/board-card.component';
import { QuotePreviewComponent } from '../../features/quotes/quote-preview/quote-preview.component';

describe('AND-001', () => {
  let http: HttpTestingController;
  let navigate: jasmine.Spy;
  const request = () => http.expectOne(r => r.method === 'POST' && r.url.endsWith('/projects/accept-quote/7'));
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, BoardCardComponent, QuotePreviewComponent],
      providers: [
        provideRouter([]),
        { provide: TenantService, useValue: { getMyTenantConfig: () => of({}) } },
        { provide: QuoteService, useValue: { getQuoteHistory: () => of({ success: true, data: [] }) } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  });
  afterEach(() => http.verify());

  it('deduplicates requests and releases the guard after malformed responses', () => {
    const service = TestBed.inject(QuoteAcceptanceService);
    const error = jasmine.createSpy();
    service.accept(7).subscribe({ error });
    service.accept(7).subscribe();
    request().flush({ success: true });
    expect(error).toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    service.accept(7).subscribe();
    request().flush({ success: true, requiresProjectData: true });
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  for (const entry of ['board', 'preview']) {
    function render() {
      const fixture = entry === 'board' ? TestBed.createComponent(BoardCardComponent)
        : TestBed.createComponent(QuotePreviewComponent);
      const component = fixture.componentInstance;
      if (component instanceof BoardCardComponent) {
        spyOn(window, 'confirm').and.returnValue(true);
        component.type = 'quoting';
        component.data = { quote_id: 7, customer_name: 'Ficticio', quote_status: 'enviada' };
      } else {
        fixture.detectChanges();
        component.quoteId = '7';
        component.quoteData = { quote_id: 7, is_current: 1, status: 'enviada', items: [] } as any;
      }
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      const button = root.querySelector<HTMLButtonElement>(entry === 'board'
        ? '.quote-actions .btn-action.primary' : '.toolbar-actions .sidebar-btn')!;
      button.click();
      button.click();
      return { fixture, root, component, button };
    }

    it(entry + ' opens the form only after the server requests it', () => {
      render();
      expect(navigate).not.toHaveBeenCalled();
      request().flush({ success: true, requiresProjectData: true });
      expect(navigate).toHaveBeenCalledOnceWith(['/projects/new', 7]);
    });
    for (const outcome of ['updated', 'unchanged']) {
      it(entry + ' shows ' + outcome + ' and links to the same project', () => {
        const { fixture, root, component } = render();
        const refresh = component instanceof BoardCardComponent ? spyOn(component.cardDeleted, 'emit') : null;
        request().flush({ success: true, requiresProjectData: false, data: { projectId: 9, created: false, outcome } });
        fixture.detectChanges();
        expect(navigate).not.toHaveBeenCalled();
        const dialog = root.querySelector('dialog')!;
        expect(dialog.open).toBeTrue();
        expect(dialog.querySelector('h2')!.textContent).toContain(outcome === 'updated' ? 'Proyecto actualizado' : 'Cotización ya aceptada');
        expect(dialog.querySelector('a')!.href).toContain('/projects/9/execution');
        dialog.querySelector('button')!.click();
        dialog.dispatchEvent(new Event('close'));
        fixture.detectChanges();
        if (refresh) expect(refresh).toHaveBeenCalled();
        if (component instanceof QuotePreviewComponent) expect(component.quoteData?.status).toBe('aceptada');
        expect(root.querySelector('dialog')).toBeNull();
      });
    }
    it(entry + ' recovers after conflict', () => {
      const error = spyOn(window, 'alert');
      const { fixture, button } = render();
      request().flush({ message: 'Conflicto' }, { status: 409, statusText: 'Conflict' });
      fixture.detectChanges();
      expect(error).toHaveBeenCalledWith('Conflicto');
      expect(button.disabled).toBeFalse();
      expect(navigate).not.toHaveBeenCalled();
    });
  }
});
