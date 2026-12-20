import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ProjectFormComponent } from './project-form/project-form.component';
import { ProjectExecutionComponent } from './project-execution/project-execution.component';
import { ProjectListComponent } from './project-list/project-list.component';
import { ProjectBoardComponent } from '../board/project-board/project-board.component';
import { BoardCardComponent } from '../../shared/cards/board-card/board-card.component';

describe('Administrative project editing', () => {
  const original = {project_name: 'Proyecto', start_date: null, estimated_end_date: null, notes: null};
  const project = {id: 7, quote_id: 2, customer_id: 3, status: 'activo', ...original};
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;
  const request = (suffix = '/projects/7', method = 'GET') =>
    http.expectOne(r => r.method === method && r.url.endsWith(suffix));
  const load = (data = project) => request().flush({success: true, data});
  const settle = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, BoardCardComponent],
      providers: [provideRouter([
        {path: 'projects/:id/edit', component: ProjectFormComponent},
        {path: 'projects/:id/execution', component: ProjectExecutionComponent},
        {path: 'projects', component: ProjectListComponent},
        {path: 'board', component: ProjectBoardComponent}
      ])]
    });
    router = TestBed.inject(Router);
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });
  afterEach(() => http.verify());

  for (const origin of ['/projects', '/board', '/projects/7/execution']) {
    it('edits, returns and reloads from ' + origin, async () => {
      const respond = (name: string) => {
        const row = {...project, project_name: name};
        if (origin === '/board') {
          request('/board/summary').flush({success: true, data: {
            active: [{...row, project_id: 7, project_status: row.status}], finished: [], evaluations: [], quoting: []
          }});
        } else if (origin === '/projects') {
          request('/projects').flush({success: true, data: [row]});
        } else load(row);
        harness.detectChanges();
      };
      await harness.navigateByUrl(origin);
      respond('Proyecto');
      const edit = harness.routeNativeElement!.querySelector<HTMLButtonElement>('[aria-label="Editar proyecto"]')!;
      const parent = jasmine.createSpy('parent');
      edit.parentElement!.parentElement!.addEventListener('click', parent);
      edit.click();
      expect(parent).not.toHaveBeenCalled();
      await settle();
      expect(router.url).toBe('/projects/7/edit');
      load();
      harness.detectChanges();
      const form = harness.routeDebugElement!.componentInstance as ProjectFormComponent;
      expect(form.projectForm.value).toEqual(original);
      form.projectForm.patchValue({project_name: 'Nuevo nombre'});
      form.onSubmit();
      form.onSubmit();
      const put = request('/projects/7', 'PUT');
      expect(put.request.body).toEqual({project_name: 'Nuevo nombre'});
      put.flush({success: true});
      await settle();
      expect(router.url).toBe(origin);
      respond('Nuevo nombre');
      expect(harness.routeNativeElement!.textContent).toContain('Nuevo nombre');
      expect(harness.routeNativeElement!.textContent).toContain('Cambios del proyecto guardados');
    });
  }

  for (const status of ['activo', 'pausado', 'finalizado', 'cancelado', 'evaluations', 'quoting']) {
    it('shows a touch-sized project pencil only on projects: ' + status, () => {
      const fixture = TestBed.createComponent(BoardCardComponent);
      const other = ['evaluations', 'quoting'].includes(status);
      fixture.componentInstance.type = other ? status : ['activo', 'pausado'].includes(status) ? 'active' : 'finished';
      fixture.componentInstance.data = {project_id: 7, project_status: status, project_name: 'Obra'};
      fixture.detectChanges();
      const host: HTMLElement = fixture.nativeElement;
      const button = host.querySelector<HTMLButtonElement>('[title="Editar proyecto"]');
      expect(!!button).toBe(!other);
      if (!button) return;
      host.style.display = 'block';
      for (const width of [280, 360, 600]) {
        host.style.width = width + 'px';
        const rect = button.getBoundingClientRect();
        expect(rect.width).toBeGreaterThanOrEqual(44);
        expect(rect.height).toBeGreaterThanOrEqual(44);
        expect(rect.right).toBeLessThanOrEqual(host.getBoundingClientRect().right + 1);
      }
    });
  }

  it('cancels without writing and ignores an external origin', async () => {
    await router.navigateByUrl('/projects/7/edit', {state: {origin: 'https://example.invalid'}});
    harness.detectChanges();
    load();
    harness.detectChanges();
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('[title="Cerrar"]')!.click();
    await settle();
    expect(router.url).toBe('/projects/7/execution');
    load();
  });

  it('returns to the list without saving changed fields on Cancelar', async () => {
    await router.navigateByUrl('/projects/7/edit', {state: {origin: 'list'}});
    harness.detectChanges();
    load();
    harness.detectChanges();
    const form = harness.routeDebugElement!.componentInstance as ProjectFormComponent;
    form.projectForm.patchValue({notes: 'Sin guardar'});
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('form button[type="button"]')!.click();
    await settle();
    expect(router.url).toBe('/projects');
    request('/projects').flush({success: true, data: [project]});
    expect(harness.routeNativeElement!.textContent).not.toContain('Cambios del proyecto guardados');
  });

  it('prevents submission before loading and after a failed read', async () => {
    const form = await harness.navigateByUrl('/projects/7/edit', ProjectFormComponent);
    form.projectForm.patchValue({project_name: 'A'});
    form.onSubmit();
    request().flush({}, {status: 404, statusText: 'Missing'});
    form.onSubmit();
    expect(form.error).toBeTruthy();
  });

  it('validates edits, clears fields and retains input after write failure', async () => {
    const form = await harness.navigateByUrl('/projects/7/edit', ProjectFormComponent);
    request().flush({success: true, data: {...project, start_date: '2027-02-02', estimated_end_date: '2027-02-01', notes: 'A'}});
    for (const patch of [{project_name: ' '}, {project_name: 'a'.repeat(256)}, {notes: 'á'.repeat(32768)},
      {start_date: '2025-02-29'}, {start_date: '2027-02-03'}]) {
      form.projectForm.patchValue({...form.initial, ...patch});
      expect(form.projectForm.invalid).toBeTrue();
      form.onSubmit();
    }
    form.projectForm.patchValue({...form.initial, notes: 'B'});
    form.onSubmit();
    const failed = request('/projects/7', 'PUT');
    expect(failed.request.body).toEqual({notes: 'B'});
    failed.flush({message: 'Error'}, {status: 400, statusText: 'Invalid'});
    expect(form.projectForm.value.notes).toBe('B');
    expect(form.submitting).toBeFalse();
    form.projectForm.patchValue({start_date: '2028-02-29', estimated_end_date: '', notes: ''});
    form.onSubmit();
    const retry = request('/projects/7', 'PUT');
    expect(retry.request.body).toEqual({start_date: '2028-02-29', estimated_end_date: null, notes: null});
    retry.flush({success: true});
    await settle();
    expect(router.url).toBe('/projects/7/execution');
    load();
  });
});
