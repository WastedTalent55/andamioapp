import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ProjectExecutionComponent } from './project-execution.component';
import { ProjectCardComponent } from '../../../shared/cards/project-card/project-card.component';
import { Project } from '../../../core/models/project.model';

describe('Project calendar dates', () => {
  const project: Project = {
    id: 1, quote_id: 2, customer_id: 3, project_name: 'Calendario',
    status: 'activo', notes: null, start_date: null, estimated_end_date: null
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, ProjectExecutionComponent, ProjectCardComponent],
      providers: [
        provideRouter([]),
        {provide: ActivatedRoute, useValue: {snapshot: {paramMap: convertToParamMap({id: '1'})}}}
      ]
    });
  });

  for (const [start, end, displayStart, displayEnd] of [
    ['2026-12-14', '2026-12-15', '14 Dec 2026', '15 Dec 2026'],
    ['2026-12-31', '2027-01-01', '31 Dec 2026', '01 Jan 2027'],
    ['2024-02-29', '2024-03-01', '29 Feb 2024', '01 Mar 2024'],
    [null, null, 'Sin definir', 'Sin definir']
  ] as const) {
    it('shows ' + start + ' and ' + end + ' in the detail and start on the list card', () => {
      const data = {...project, start_date: start, estimated_end_date: end};
      const detail = TestBed.createComponent(ProjectExecutionComponent);
      detail.detectChanges();
      const http = TestBed.inject(HttpTestingController);
      http.expectOne(req => req.method === 'GET' && req.url.endsWith('/projects/1'))
        .flush({success: true, data});
      detail.detectChanges();
      expect(detail.nativeElement.textContent).toContain('Inicio: ' + displayStart);
      expect(detail.nativeElement.textContent).toContain('Entrega estimada: ' + displayEnd);
      const card = TestBed.createComponent(ProjectCardComponent);
      card.componentInstance.project = data;
      card.detectChanges();
      expect(card.nativeElement.textContent).toContain(start ? displayStart : 'Sin fecha de inicio');
      http.verify();
    });
  }
});
