import {By} from '@angular/platform-browser';
import {NgControl} from '@angular/forms';
import {capitalizeName} from '../utils/name-capitalization';
import {Component} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {HttpClientTestingModule, HttpTestingController} from '@angular/common/http/testing';
import {ActivatedRoute, convertToParamMap, provideRouter, Router} from '@angular/router';
import {FormControl, ReactiveFormsModule} from '@angular/forms';
import {CapitalizeOnBlurDirective} from './capitalize-on-blur.directive';
import {CustomerFormComponent} from '../../features/customers/customer-form/customer-form.component';
import {AddressAutocompleteComponent} from '../components/address-autocomplete/address-autocomplete.component';
import {TenantFormComponent} from '../../features/tenant/tenant-form/tenant-form.component';
import {RegisterComponent} from '../../features/auth/register/register.component';
import {ProjectFormComponent} from '../../features/projects/project-form/project-form.component';

@Component({standalone: true, imports: [ReactiveFormsModule, CapitalizeOnBlurDirective],
  template: '<input capitalizeOnBlur="person" [formControl]="name">'})
class Host { name = new FormControl('juan'); }

function type(input: HTMLInputElement, value: string, inputType = 'insertText') {
  input.value = value;
  input.dispatchEvent(new InputEvent('input', {inputType, bubbles: true}));
}

describe('Capitalization at the form boundary', () => {
  let http: HttpTestingController;
  let route: {snapshot: {paramMap: ReturnType<typeof convertToParamMap>, queryParamMap: ReturnType<typeof convertToParamMap>}};
  const geo = {place_id: 'test', latitude: 0, longitude: -10, city: 'mi ciudad', state: 'estado',
    postal_code: '03100', country: 'México'};
  beforeEach(() => {
    route = {snapshot: {paramMap: convertToParamMap({}), queryParamMap: convertToParamMap({})}};
    TestBed.configureTestingModule({
      imports: [Host, HttpClientTestingModule, CustomerFormComponent, TenantFormComponent, RegisterComponent, ProjectFormComponent],
      providers: [provideRouter([]), {provide: ActivatedRoute, useValue: route}]
    });
    spyOn(AddressAutocompleteComponent.prototype, 'ngAfterViewInit').and.stub();
    spyOn(RegisterComponent.prototype, 'ngAfterViewInit').and.stub();
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    spyOn(window, 'alert');
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const entries = [
    ['customer', 'first_name', 'ana maría', 'Ana María', 'rosa', 'Rosa'],
    ['customer', 'last_name', 'del rio garcia', 'del Rio Garcia', 'de la cruz', 'de la Cruz'],
    ['customer', 'address', 'calle sol 3B', 'Calle Sol 3B', 'av. norte 4A', 'av. norte 4A'],
    ['register', 'name', 'juan pérez', 'Juan Pérez', 'diego', 'Diego'],
    ['tenant', 'company_name', 'servicios del valle', 'Servicios del Valle', 'iPhone BBVA S.A. de C.V.', 'iPhone BBVA S.A. de C.V.'],
    ['tenant', 'owner_name', 'juan pérez', 'Juan Pérez', 'ana', 'Ana'],
    ['tenant', 'address', 'colonia del valle', 'Colonia del Valle', 'calle luna 3B', 'Calle Luna 3B'],
    ['project', 'project_name', 'obra de prueba', 'Obra de Prueba', 'equipo PVC', 'Equipo PVC']
  ] as const;

  async function entryForm(kind: typeof entries[number][0]) {
    if (kind === 'customer') {
      route.snapshot.paramMap = convertToParamMap({id: 7});
      const f = TestBed.createComponent(CustomerFormComponent);
      f.detectChanges();
      http.expectOne(r => r.url.endsWith('/customers/7')).flush({success: true, data: {
        ...geo, id: 7, first_name: 'histórico', last_name: 'anterior', full_address: 'calle anterior'}});
      return f;
    }
    if (kind === 'tenant') {
      const f = TestBed.createComponent(TenantFormComponent);
      f.detectChanges();
      http.expectOne(r => r.url.endsWith('/config')).flush({success: true, data: [{
        company_name: 'empresa original', owner_name: 'propietario original', address: 'calle anterior'}]});
      return f;
    }
    if (kind === 'project') {
      route.snapshot.paramMap = convertToParamMap({quoteId: 2});
      const f = TestBed.createComponent(ProjectFormComponent);
      f.detectChanges();
      http.expectOne(r => r.url.endsWith('/quotes/2')).flush({success: true, data: {customer_name: 'juan', quote_folio: 'A-2'}});
      return f;
    }
    const f = TestBed.createComponent(RegisterComponent);
    const c = f.componentInstance;
    c.email = 'test@example.invalid';
    c.password = c.confirmPassword = 'Example123';
    f.detectChanges();
    await f.whenStable();
    return f;
  }

  for (const [kind, key, raw, expected, next, nextExpected] of entries) {
    it('restarts casing after clearing ' + kind + '.' + key, async () => {
      const f = await entryForm(kind);
      f.detectChanges();
      const element = f.debugElement.query(By.css(key === 'name' ? '#name' : '[formControlName="' + key + '"]'));
      const input: HTMLInputElement = element.nativeElement;
      const control = element.injector.get(NgControl);
      const check = (value: string) => {
        f.detectChanges();
        expect(input.value).toBe(value);
        expect(control.value).toBe(value);
        if (f.componentInstance instanceof RegisterComponent) expect(f.componentInstance.name).toBe(value);
      };
      const leave = () => input.dispatchEvent(new Event('blur'));
      const replace = (value: string) => {
        input.focus();
        input.select();
        type(input, '', 'deleteContentBackward');
        type(input, value);
      };
      const initial = input.value;
      type(input, raw);
      leave();
      check(expected);
      const custom = expected === 'del Rio Garcia' ? 'Del Rio Garcia' : expected[0].toLowerCase() + expected.slice(1);
      type(input, custom);
      leave();
      check(custom);
      replace(raw);
      leave();
      check(expected);
      replace(next);
      leave();
      check(nextExpected);
      replace(initial);
      leave();
      check(initial);
      type(input, raw);
      leave();
      check(expected);
      type(input, custom);
      leave();
      replace(raw);
      expect(input.value).toBe(raw);
      expect(document.activeElement).toBe(input);
      const c = f.componentInstance;
      if (c instanceof RegisterComponent) c.register();
      else if (c instanceof TenantFormComponent) c.saveTenant();
      else c.onSubmit();
      check(expected);
      const req = http.expectOne(r => r.method === (kind === 'customer' ? 'PUT' : 'POST'));
      expect(req.request.body[key]).toBe(expected);
    });
  }

  it('keeps owner overrides independent of company clearing and programmatic writes', async () => {
    const f = await entryForm('tenant');
    const c = f.componentInstance as TenantFormComponent;
    const owner = f.nativeElement.querySelector('[formControlName="owner_name"]');
    const business = f.nativeElement.querySelector('[formControlName="company_name"]');
    type(owner, 'juan pérez');
    owner.dispatchEvent(new Event('blur'));
    type(owner, 'juan Pérez');
    owner.dispatchEvent(new Event('blur'));
    type(business, 'servicios del valle');
    business.dispatchEvent(new Event('blur'));
    type(business, '');
    type(business, 'servicios del valle');
    c.saveTenant();
    expect(http.expectOne(r => r.method === 'POST').request.body).toEqual(jasmine.objectContaining({
      owner_name: 'juan Pérez', company_name: 'Servicios del Valle', address: 'calle anterior'
    }));
    c.tenantForm.patchValue({owner_name: 'nombre antiguo'}, {emitEvent: false});
    owner.dispatchEvent(new Event('blur'));
    expect(owner.value).toBe('nombre antiguo');
    c.tenantForm.reset({company_name: 'empresa histórica'});
    business.dispatchEvent(new Event('blur'));
    expect(business.value).toBe('empresa histórica');
  });

  it('buffers composition and handles paste, autofill, late writes, reset and restoration', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input');
    const control = fixture.componentInstance.name;
    const leave = () => input.dispatchEvent(new Event('blur'));
    input.dispatchEvent(new Event('compositionstart'));
    type(input, 'iñaki');
    expect(control.value).toBe('juan');
    input.dispatchEvent(new Event('compositionend'));
    expect(control.value).toBe('iñaki');
    leave();
    expect(control.value).toBe('Iñaki');
    for (const [event, raw, expected] of [
      ['insertFromPaste', 'maría', 'María'], ['insertReplacementText', 'josé', 'José']
    ]) {
      type(input, raw, event);
      expect(input.value).toBe(raw);
      leave();
      expect(input.value).toBe(expected);
      expect(control.value).toBe(expected);
    }
    type(input, 'otro');
    control.patchValue('histórico', {emitEvent: false});
    leave();
    expect(input.value).toBe('histórico');
    type(input, 'algo');
    type(input, 'histórico');
    leave();
    expect(control.value).toBe('histórico');
    control.reset('otra');
    leave();
    expect(input.value).toBe('otra');
  });

  it('honors a personal casing correction at submit and resets it on new content', () => {
    const f = TestBed.createComponent(CustomerFormComponent);
    const c = f.componentInstance;
    c.embedded = true;
    f.detectChanges();
    const name = f.nativeElement.querySelector('#customer-first_name');
    type(name, '   ');
    c.onSubmit();
    expect(c.customerForm.controls['first_name'].invalid).toBeTrue();
    type(name, 'maría');
    name.dispatchEvent(new Event('blur'));
    expect(name.value).toBe('María');
    type(name, 'mARÍA');
    type(f.nativeElement.querySelector('#customer-address'), 'calle 5 de mayo');
    c.onSubmit();
    expect(http.expectOne(r => r.method === 'POST').request.body.first_name).toBe('mARÍA');
    type(name, 'mARÍA sol');
    name.dispatchEvent(new Event('blur'));
    expect(name.value).toBe('María Sol');
  });

  for (const mode of ['direct', 'quote', 'embedded']) {
    it('sends only eligible changes for ' + mode + ' customer creation', () => {
      if (mode === 'quote') route.snapshot.queryParamMap = convertToParamMap({intent: 'quote'});
      const f = TestBed.createComponent(CustomerFormComponent);
      const c = f.componentInstance;
      c.embedded = mode === 'embedded';
      f.detectChanges();
      if (c.embedded) type(f.nativeElement.querySelector('#customer-address'), 'calle sol 3B');
      else c.onAddressSelected({...geo, full_address: 'calle sol 3B'});
      const before = c.customerForm.getRawValue();
      type(f.nativeElement.querySelector('#customer-first_name'), '  juan  carlos ');
      type(f.nativeElement.querySelector('#customer-last_name'), 'DE LA CRUZ');
      c.onSubmit();
      const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/customers'));
      expect(req.request.body).toEqual({...before, first_name: 'Juan Carlos', last_name: 'de la Cruz',
        address: c.embedded ? 'Calle Sol 3B' : 'calle sol 3B'});
    });
  }

  for (const raw of ['del rio garcia', 'Del rio garcia']) {
    it('treats clearing and re-entering ' + raw + ' as a fresh surname in edit mode', () => {
      route.snapshot.paramMap = convertToParamMap({id: 7});
      const f = TestBed.createComponent(CustomerFormComponent);
      f.detectChanges();
      http.expectOne(r => r.method === 'GET').flush({success: true, data: {
        ...geo, id: 7, first_name: 'juan', last_name: 'CLI-009', full_address: 'calle sol 3B'}});
      f.detectChanges();
      const input: HTMLInputElement = f.nativeElement.querySelector('#customer-last_name');
      const phone: HTMLInputElement = f.nativeElement.querySelector('#customer-phone');
      const c = f.componentInstance;
      expect(input.value).toBe('CLI-009');
      input.focus();
      type(input, 'del rio garcia');
      phone.focus();
      expect(input.value).toBe('del Rio Garcia');
      input.focus();
      type(input, '', 'deleteContentBackward');
      for (const letter of raw) type(input, input.value + letter);
      phone.focus();
      expect(input.value).toBe('del Rio Garcia');
      expect(c.customerForm.controls['last_name'].value).toBe('del Rio Garcia');
      c.onSubmit();
      expect(http.expectOne(r => r.method === 'PUT').request.body.last_name).toBe('del Rio Garcia');
    });
  }

  it('preserves a deliberate surname case correction when the text is retained', () => {
    route.snapshot.paramMap = convertToParamMap({id: 7});
    const f = TestBed.createComponent(CustomerFormComponent);
    f.detectChanges();
    http.expectOne(r => r.method === 'GET').flush({success: true, data: {
      ...geo, id: 7, first_name: 'juan', last_name: 'CLI-009', full_address: 'calle sol 3B'}});
    f.detectChanges();
    const input = f.nativeElement.querySelector('#customer-last_name');
    type(input, 'del rio garcia');
    input.dispatchEvent(new Event('blur'));
    type(input, 'Del Rio Garcia');
    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('Del Rio Garcia');
    f.componentInstance.onSubmit();
    expect(http.expectOne(r => r.method === 'PUT').request.body.last_name).toBe('Del Rio Garcia');
  });

  const surnames = [
    ['del rio garcia', 'del Rio Garcia'],
    ['del río garcía', 'del Río García'],
    ['DEL RÍO GARCÍA', 'del Río García'],
    ['de la cruz', 'de la Cruz'],
    ['DE LA CRUZ', 'de la Cruz'],
    ['pérez garcía', 'Pérez García'],
    ['DE LOS SANTOS', 'de los Santos'],
    ['muñoz del río', 'Muñoz del Río']
  ] as const;

  for (const [raw, expected] of surnames) {
    it('normalizes surname ' + raw + ' independently and idempotently', () => {
      expect(capitalizeName(raw, 'person', 'surname')).toBe(expected);
      expect(capitalizeName(expected, 'person', 'surname')).toBe(expected);
    });

    for (const edit of [false, true]) {
      for (const leave of [true, false]) {
        it((edit ? 'edits ' : 'creates ') + raw + (leave ? ' on focus transfer' : ' on submit without blur'), () => {
          if (edit) route.snapshot.paramMap = convertToParamMap({id: 7});
          const f = TestBed.createComponent(CustomerFormComponent);
          f.detectChanges();
          const c = f.componentInstance;
          if (edit) {
            http.expectOne(r => r.method === 'GET' && r.url.endsWith('/customers/7')).flush({
              success: true, data: {...geo, id: 7, first_name: 'juan', last_name: 'CLI-009', full_address: 'calle sol 3B'}
            });
          } else {
            c.customerForm.patchValue({first_name: 'Juan', address: 'Calle Sol 3B'});
          }
          f.detectChanges();
          const before = c.customerForm.getRawValue();
          const input: HTMLInputElement = f.nativeElement.querySelector('#customer-last_name');
          const control = c.customerForm.controls['last_name'];
          const injector = f.debugElement.query(By.css('#customer-last_name')).injector;
          const directive = injector.get(CapitalizeOnBlurDirective);
          expect(directive.personContext).toBe('surname');
          expect(injector.get(NgControl).valueAccessor).toBe(directive);
          expect(getComputedStyle(input).textTransform).toBe('none');
          input.focus();
          type(input, raw);
          expect(input.value).toBe(raw);
          expect(control.value).toBe(raw);
          if (leave) {
            f.nativeElement.querySelector('#customer-phone').focus();
            f.detectChanges();
            expect(input.value).toBe(expected);
            expect(control.value).toBe(expected);
          } else {
            expect(document.activeElement).toBe(input);
          }
          c.onSubmit();
          const request = http.expectOne(r => r.method === (edit ? 'PUT' : 'POST') &&
            r.url.endsWith(edit ? '/customers/7' : '/customers'));
          expect(input.value).toBe(expected);
          expect(control.value).toBe(expected);
          expect(request.request.body).toEqual({...before, last_name: expected});
        });
      }
    }
  }

  for (const edit of ['phone', 'first_name', 'address']) {
    it('keeps other fields and address metadata on PUT changing ' + edit, () => {
      route.snapshot.paramMap = convertToParamMap({id: 7});
      const f = TestBed.createComponent(CustomerFormComponent);
      f.detectChanges();
      http.expectOne(r => r.url.endsWith('/customers/7')).flush({success: true, data: {
        ...geo, id: 7, first_name: 'juan', last_name: 'pérez', phone: '00', full_address: 'calle sol 3B'}});
      f.detectChanges();
      const before = f.componentInstance.customerForm.getRawValue();
      const raw = edit === 'phone' ? '01' : edit === 'address' ? 'calle real 3B' : 'diego';
      type(f.nativeElement.querySelector('#customer-' + edit), raw);
      f.componentInstance.onSubmit();
      const req = http.expectOne(r => r.method === 'PUT');
      expect(req.request.body).toEqual({...before, [edit]: edit === 'phone' ? raw :
        edit === 'address' ? 'Calle Real 3B' : 'Diego'});
    });
  }

  it('respects casing overrides across focus and retry until content changes', () => {
    const f = TestBed.createComponent(TenantFormComponent);
    f.detectChanges();
    http.expectOne(r => r.url.endsWith('/config')).flush({success: true, data: [{bank_name: 'mi banco'}]});
    const field = (key: string) => f.nativeElement.querySelector('[formControlName="' + key + '"]');
    const input = field('company_name');
    type(input, 'solar');
    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('Solar');
    type(input, 'sOLaR');
    input.dispatchEvent(new Event('blur'));
    input.focus();
    input.blur();
    type(field('owner_name'), 'mARÍA');
    type(field('address'), 'colonia del valle');
    for (const company_name of ['sOLaR', 'sOLaR', 'Solar Norte']) {
      if (company_name === 'Solar Norte') type(input, 'solar norte');
      f.componentInstance.saveTenant();
      const req = http.expectOne(r => r.url.endsWith('/update'));
      expect(req.request.body).toEqual(jasmine.objectContaining({company_name, owner_name: 'María',
        address: 'Colonia del Valle', bank_name: 'mi banco'}));
      req.flush({}, {status: 500, statusText: 'Test'});
    }
    field('no_physical_address').click();
    f.componentInstance.saveTenant();
    expect(http.expectOne(r => r.method === 'POST').request.body.address).toBe('Sin dirección física');
  });

  it('keeps custom ngModel casing through blur and repeated submits', async () => {
    const f = TestBed.createComponent(RegisterComponent);
    const c = f.componentInstance;
    f.detectChanges();
    await f.whenStable();
    const name = f.nativeElement.querySelector('#name');
    type(name, 'maría');
    name.dispatchEvent(new Event('blur'));
    f.detectChanges();
    expect(c.name).toBe('María');
    type(name, 'mARÍA');
    name.dispatchEvent(new Event('blur'));
    c.email = 'test@example.invalid';
    c.password = c.confirmPassword = 'Example123';
    for (let attempt = 0; attempt < 2; attempt++) {
      c.register();
      const req = http.expectOne(r => r.url.endsWith('/register'));
      expect(req.request.body.name).toBe('mARÍA');
      req.flush({}, {status: 409, statusText: 'Test'});
      f.detectChanges();
    }
  });

  it('normalizes ngModel on submit and leaves provider identity to Google', async () => {
    const f = TestBed.createComponent(RegisterComponent);
    const c = f.componentInstance;
    c.signUpWithEmail();
    f.detectChanges();
    await f.whenStable();
    c.email = 'test@example.invalid';
    c.password = c.confirmPassword = 'Example123';
    type(f.nativeElement.querySelector('#name'), '  ana  del río ');
    c.register();
    expect(http.expectOne(r => r.url.endsWith('/register')).request.body).toEqual({
      name: 'Ana del Río', email: c.email, password: c.password});
    c.handleGoogleLogin({credential: 'fake'});
    const google = http.expectOne(r => r.url.endsWith('/google'));
    expect(google.request.body).toEqual({token: 'fake'});
    const storage = spyOn(Storage.prototype, 'setItem');
    google.flush({success: true, user_name: 'jUaN', tenant_id: 4, token: 'fake'});
    expect(storage).toHaveBeenCalledWith('andamio_user_name', 'jUaN');
  });

  for (const value of [null, '   ', 'obra de PVC', 'a'.repeat(255)]) {
    it('handles generated, blank or edited project names, length ' + value?.length, () => {
      route.snapshot.paramMap = convertToParamMap({quoteId: 2});
      const f = TestBed.createComponent(ProjectFormComponent);
      f.detectChanges();
      http.expectOne(r => r.url.endsWith('/quotes/2')).flush({success: true, data: {customer_name: 'juan', quote_folio: 'abc-12'}});
      const input = f.nativeElement.querySelector('[formControlName="project_name"]');
      if (value !== null) type(input, value);
      f.componentInstance.onSubmit();
      if (value === '   ') {
        expect(f.componentInstance.projectForm.invalid).toBeTrue();
        return;
      }
      const req = http.expectOne(r => r.method === 'POST');
      expect(req.request.body.project_name).toBe(value === null ? 'Proyecto juan — Folio abc-12' :
        value.length === 255 ? 'A' + 'a'.repeat(254) : 'Obra de PVC');
    });
  }
});
