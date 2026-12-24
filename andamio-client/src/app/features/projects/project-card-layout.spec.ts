import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { ProjectListComponent } from './project-list/project-list.component';
import { ProjectBoardComponent } from '../board/project-board/project-board.component';

describe('Responsive project cards', () => {
  const rows = ['activo', 'pausado', 'finalizado', 'cancelado'].map((status, i) => {
    const text = ['Obra', 'Proyecto de mantenimiento y remodelación '.repeat(4),
      'M'.repeat(80), 'Dirección '.repeat(12)][i];
    return {
      id: i + 1, project_id: i + 1, quote_id: i + 1, status, project_status: status,
      project_name: text, requested_work: text, customer_name: text, customer_address: text,
      full_address: text, phone: '0000000000', start_date: i % 2 ? null : '2026-12-01',
      total_amount: 99999999.99
    };
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, ProjectListComponent, ProjectBoardComponent],
      providers: [provideRouter([])]
    });
  });

  function checkText(card: HTMLElement, selector: string) {
    const bounds = card.getBoundingClientRect();
    expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth + 1);
    card.querySelectorAll<HTMLElement>(selector).forEach(el => {
      const box = el.getBoundingClientRect();
      expect(box.left).toBeGreaterThanOrEqual(bounds.left - 1);
      expect(box.right).toBeLessThanOrEqual(bounds.right + 1);
      expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth + 1);
      expect(el.scrollHeight).toBeLessThanOrEqual(el.clientHeight + 1);
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const lines = Array.from(range.getClientRects());
        expect(lines.length).toBeGreaterThan(0);
        for (const line of lines) {
          expect(line.left).toBeGreaterThanOrEqual(box.left - 1);
          expect(line.right).toBeLessThanOrEqual(box.right + 1);
          expect(line.bottom).toBeLessThanOrEqual(bounds.bottom + 1);
        }
      }
    });
  }

  it('wraps list content without clipping amounts, dates or navigation', () => {
    const fixture = TestBed.createComponent(ProjectListComponent);
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/projects'))
      .flush({success: true, data: rows});
    fixture.detectChanges();
    const grid: HTMLElement = fixture.nativeElement.querySelector('.project-grid');
    const cards = grid.querySelectorAll<HTMLElement>('.project-card');
    expect(cards.length).toBe(4);
    for (const width of [241, 281, 296, 311, 561, 562, 765, 689, 945, 1376]) {
      grid.style.width = width + 'px';
      expect(grid.scrollWidth).toBeLessThanOrEqual(grid.clientWidth + 1);
      cards.forEach(card => checkText(card, '.project-name, .customer-name, .info-row'));
    }
    expect(cards[1].textContent).toContain('Sin fecha de inicio');
    expect(cards[0].textContent).toContain('99,999,999.99');
    cards[0].click();
    expect(navigate).toHaveBeenCalledWith(['/projects', 1, 'execution']);
  });

  it('keeps the 300px Kanban columns scrollable and text inside project cards', () => {
    const fixture = TestBed.createComponent(ProjectBoardComponent);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/board/summary'))
      .flush({success: true, data: {active: rows.slice(0, 2), finished: rows.slice(2),
        evaluations: [{eval_id: 8}], quoting: [{quote_id: 9}]}});
    fixture.detectChanges();
    const board: HTMLElement = fixture.nativeElement.querySelector('.kanban-board');
    board.style.width = '232px';
    board.scrollLeft = 100;
    expect(board.scrollLeft).toBeGreaterThan(0);
    const columns = board.querySelectorAll('app-board-column');
    expect(columns.length).toBe(4);
    columns.forEach(col => expect(col.getBoundingClientRect().width).toBeCloseTo(300, 0));
    const cards = board.querySelectorAll<HTMLElement>('.active-border, .finished-border');
    expect(cards.length).toBe(4);
    cards.forEach(card => checkText(card, '.card-work, .card-client, .address'));
    board.querySelectorAll('.eval-border .card-work, .quote-border .card-work').forEach(el =>
      expect(getComputedStyle(el).overflowWrap).not.toBe('anywhere'));
  });
});
