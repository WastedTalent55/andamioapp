import { HttpClientTestingModule } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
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
