import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { EvaluationDetailComponent } from '../../../features/evaluations/evaluation-detail/evaluation-detail.component';
import { ActivatedRoute, convertToParamMap, Router, provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BoardCardComponent } from './board-card.component';

describe('BoardCardComponent', () => {
  let component: BoardCardComponent;
  let fixture: ComponentFixture<BoardCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BoardCardComponent, HttpClientTestingModule],
      providers: [provideRouter([])]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(BoardCardComponent);
    component = fixture.componentInstance;
    component.data = {created_at: '2026-12-16T10:00:00', requested_work: 'Visita'};
  });

  it('restores notes, edit and delete actions when notes are cleared', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const host = fixture.nativeElement;
    component.data.eval_id = 7;
    component.data.requirements = 'Visita';
    fixture.detectChanges();
    expect(host.querySelector('[title="Editar evaluación"]')).toBeNull();
    host.querySelector('.evaluation-note-actions button').click();
    expect(navigate).toHaveBeenCalledWith(['/evaluations', 7, 'details']);
    for (const value of [null, undefined, '', '  \n ']) {
      component.data.requirements = value;
      fixture.detectChanges();
      expect(host.querySelector('.evaluation-note-actions')).toBeNull();
      expect(host.querySelector('.btn-action').textContent).toContain('Crear Notas');
      expect(host.querySelector('.delete')).toBeTruthy();
      host.querySelector('[title="Editar evaluación"]').click();
      expect(navigate).toHaveBeenCalledWith(['/evaluations', 7, 'edit']);
    }
  });

  it('opens the linked form once and allows retry after cancelled navigation', async () => {
    component.data.eval_id = 7;
    component.data.requirements = '  Medidas  ';
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(false);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.evaluation-note-actions button:last-child');
    button.click();
    button.click();
    expect(navigate).toHaveBeenCalledOnceWith(['/evaluations', 7, 'create-quote']);
    await fixture.whenStable();
    button.click();
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(component.data.requirements).toBe('  Medidas  ');
  });

  it('guards invalid ids, linked quotes and deletion', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate');
    component.data.requirements = 'Medidas';
    for (const id of [undefined, null, 0, -1, 1.5, NaN]) {
      component.data.eval_id = id;
      component.createQuote();
    }
    component.data.eval_id = 7;
    component.data.quote_id = 9;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Crear cotización');
    component.createQuote();
    component.data.quote_id = null;
    component.deleting = true;
    component.createQuote();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('preserves delete cancellation, conflict handling and success', () => {
    const http = TestBed.inject(HttpTestingController);
    spyOn(window, 'confirm').and.returnValues(false, true, true);
    spyOn(window, 'alert');
    spyOn(component.cardDeleted, 'emit');
    component.data.eval_id = 7;
    component.data.requirements = 'Notas';
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.delete');
    button.click();
    http.expectNone(r => r.method === 'DELETE');
    button.click();
    expect(component.canCreateQuote).toBeFalse();
    const request = () => http.expectOne(r => r.method === 'DELETE' && r.url.endsWith('/evaluations/7'));
    request().flush({message: 'Vinculada'}, {status: 409, statusText: 'Conflict'});
    expect(window.alert).toHaveBeenCalledWith(jasmine.stringContaining('Vinculada'));
    expect(component.cardDeleted.emit).not.toHaveBeenCalled();
    button.click();
    request().flush({success: true});
    expect(component.cardDeleted.emit).toHaveBeenCalledTimes(1);
    http.verify();
  });

  it('keeps both actions aligned and readable at narrow and wide card widths', () => {
    const host: HTMLElement = fixture.nativeElement;
    host.style.display = 'block';
    component.data.eval_id = 7;
    component.data.requirements = 'Notas';
    fixture.detectChanges();
    const buttons = host.querySelectorAll<HTMLButtonElement>('.evaluation-note-actions button');
    expect(buttons.length).toBe(2);
    for (const width of [260, 320, 450]) {
      host.style.width = width + 'px';
      const [a, b] = [buttons[0].getBoundingClientRect(), buttons[1].getBoundingClientRect()];
      expect(a.width).toBeGreaterThan(0);
      expect(a.width).toBeCloseTo(b.width, 0);
      expect(a.height).toBe(b.height);
      expect(a.top).toBe(b.top);
      expect(a.right).toBeLessThan(b.left);
      buttons.forEach(btn => expect(btn.scrollWidth).toBeLessThanOrEqual(btn.clientWidth));
    }
  });

  for (const [time, expected] of [
    ['08:05', '8:05 AM'], ['16:30', '4:30 PM'], ['00:00', '12:00 AM']
  ]) {
    it('renders the scheduled day and time ' + time + ' independently of creation', () => {
      component.data.eval_date = '2026-12-18T' + time + ':00';
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.card-date').textContent.trim().replace(/\s+/g, ' '))
        .toBe('Fri 18 Dec · ' + expected);
    });
  }

  for (const value of [null, undefined, '2026-12-18']) {
    it('does not substitute creation time for ' + value, () => {
      component.data.eval_date = value;
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.card-date').textContent.trim()).toBe('Sin horario definido');
    });
  }

  it('keeps the quote creation date', () => {
    component.type = 'quoting';
    component.data.eval_date = '2026-12-18T16:30:00';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.card-date').textContent.trim()).toBe('16 Dec 2026');
  });

  for (const type of ['active', 'finished']) {
    it('keeps the appointment out of ' + type + ' project cards', () => {
      component.type = type;
      component.data.eval_date = '2026-12-18T16:30:00';
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.card-date')).toBeNull();
    });
  }

  it('renders the evaluation card', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.eval-border')).toBeTruthy();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('Evaluation notes from the board', () => {
  it('reads and complements the same evaluation before returning to the board', () => {
    TestBed.configureTestingModule({
      imports: [EvaluationDetailComponent, HttpClientTestingModule],
      providers: [provideRouter([]), {provide: ActivatedRoute, useValue: {
        snapshot: {paramMap: convertToParamMap({id: 7})}
      }}]
    });
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    spyOn(window, 'alert');
    const http = TestBed.inject(HttpTestingController);
    const detail = TestBed.createComponent(EvaluationDetailComponent).componentInstance;
    detail.ngOnInit();
    http.expectOne(r => r.method === 'GET' && r.url.endsWith('/evaluations/7'))
      .flush({success: true, data: {requirements: 'Medidas'}});
    expect(detail.notesForm.value.notes).toBe('Medidas');
    detail.notesForm.patchValue({notes: 'Medidas y materiales'});
    detail.saveNotes();
    const save = http.expectOne(r => r.method === 'PUT' && r.url.endsWith('/evaluations/7'));
    expect(save.request.body).toEqual({requirements: 'Medidas y materiales'});
    save.flush({success: true});
    expect(navigate).toHaveBeenCalledWith(['/board']);
    http.verify();
  });
});
