import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { ProjectFormComponent } from './project-form.component';

describe('Project form dates', () => {
  it('sends both native date values unchanged when creating a project', () => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, ProjectFormComponent],
      providers: [
        provideRouter([]),
        {provide: ActivatedRoute, useValue: {snapshot: {paramMap: convertToParamMap({quoteId: '2'})}}}
      ]
    });
    const http = TestBed.inject(HttpTestingController);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(ProjectFormComponent);
    fixture.detectChanges();
    http.expectOne(req => req.url.endsWith('/quotes/2')).flush({success: true, data: {quote_id: 2}});
    const dates = {start_date: '2024-02-29', estimated_end_date: '2024-03-01'};
    for (const [key, date] of Object.entries(dates)) {
      const input = fixture.nativeElement.querySelector('input[formControlName="' + key + '"]');
      input.value = date;
      input.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    const request = http.expectOne(req => req.method === 'POST' && req.url.endsWith('/projects/from-quote/2'));
    expect(request.request.body).toEqual(jasmine.objectContaining(dates));
    request.flush({success: true, data: {outcome: 'created', projectId: 1}});
    http.verify();
  });
});
