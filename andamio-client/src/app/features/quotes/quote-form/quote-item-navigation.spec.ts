import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { EvaluationService } from '../../../core/services/evaluation.service';
import { QuoteService } from '../../../core/services/quote.service';
import { QuoteFormComponent } from './quote-form.component';

describe('Quote item entry', () => {
  let fixture: ComponentFixture<QuoteFormComponent>;
  let form: QuoteFormComponent;
  let quotes: jasmine.SpyObj<QuoteService>;
  let host: HTMLElement;

  beforeEach(() => {
    quotes = jasmine.createSpyObj('QuoteService', ['getQuoteByEvaluationId', 'getQuoteById', 'createQuote', 'updateQuote']);
    quotes.createQuote.and.returnValue(of({success: true, data: {quoteId: 8}}));
    quotes.updateQuote.and.returnValue(of({success: true, quoteId: 10, versioned: true}));
    const route = {snapshot: {paramMap: convertToParamMap({customerId: 3})}};
    TestBed.configureTestingModule({
      imports: [QuoteFormComponent],
      providers: [
        provideRouter([]), {provide: ActivatedRoute, useValue: route},
        {provide: QuoteService, useValue: quotes},
        {provide: EvaluationService, useValue: {getEvaluationById: () => of({
          success: true, data: {customer_id: 3, evaluation_cost: 25, requirements: 'Medidas'}
        })}}
      ]
    });
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    spyOn(window, 'alert');
    fixture = TestBed.createComponent(QuoteFormComponent);
    // Native clicks can trigger an application tick before the next manual detectChanges.
    TestBed.inject(ApplicationRef).attachView(fixture.componentRef.hostView);
    form = fixture.componentInstance;
    host = fixture.nativeElement;
  });

  async function render() {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    await Promise.resolve();
  }

  async function start(params: Record<string, number> = {customerId: 3}) {
    Object.assign(TestBed.inject(ActivatedRoute).snapshot, {paramMap: convertToParamMap(params)});
    await render();
  }

  function description(type: string, index: number) {
    return host.querySelectorAll<HTMLInputElement>('[formArrayName="' + type + 'Items"] .input-desc')[index];
  }

  for (const [index, type] of (['labor', 'material'] as const).entries()) {
    it('keeps one ' + type + ' action below its list, including after removing all rows', async () => {
      await start();
      const section = host.querySelectorAll('.form-section')[index];
      const buttons = section.querySelectorAll<HTMLButtonElement>('.btn-add-industrial');
      expect(buttons.length).toBe(1);
      const button = buttons[0];
      expect(button.type).toBe('button');
      expect(button.disabled).toBeFalse();
      expect(button.parentElement!.previousElementSibling!.classList).toContain('items-list');
      expect(button.parentElement!.nextElementSibling!.classList).toContain('section-subtotal');
      for (let i = 0; i < 2; i++) {
        button.click();
        await render();
        expect(document.activeElement).toBe(description(type, i));
      }
      expect(Array.from(section.querySelectorAll('input,button')).map(el =>
        el.getAttribute('formControlName') || el.className)).toEqual([
          'description', 'unit_price', 'quantity', 'unit', 'btn-remove',
          'description', 'unit_price', 'quantity', 'unit', 'btn-remove', 'btn-add-industrial'
        ]);
      form.removeRow(type, 1);
      form.removeRow(type, 0);
      await render();
      expect(button.isConnected).toBeTrue();
      button.click();
      await render();
      expect(document.activeElement).toBe(description(type, 0));
      expect(quotes.createQuote).not.toHaveBeenCalled();
      expect(quotes.updateQuote).not.toHaveBeenCalled();
      expect(window.alert).not.toHaveBeenCalled();
    });
  }

  it('focuses only the last requested group even if its index changes', async () => {
    await start();
    const focus = spyOn(HTMLInputElement.prototype, 'focus').and.callThrough();
    form.addRow('material');
    form.addRow('labor');
    form.addRow('material');
    form.removeRow('material', 0);
    await render();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(description('material', 0));
    form.addRow('labor');
    await render();
    expect(document.activeElement).toBe(description('labor', 1));
  });

  it('does not redirect focus to another row if the new group was removed', async () => {
    await start();
    form.addRow('labor');
    await render();
    const focus = spyOn(HTMLInputElement.prototype, 'focus');
    form.addRow('labor');
    form.removeRow('labor', 1);
    await render();
    expect(focus).not.toHaveBeenCalled();
  });

  it('cancels outstanding focus on destruction', async () => {
    await start();
    const focus = spyOn(HTMLInputElement.prototype, 'focus');
    form.addRow('material');
    fixture.detectChanges();
    fixture.destroy();
    TestBed.inject(ApplicationRef).tick();
    await Promise.resolve();
    expect(focus).not.toHaveBeenCalled();
  });

  const work = {description: 'Servicio', unit_price: 100, quantity: 2, unit: 'SERVICIO'};
  const supply = {description: 'Pintura', unit_price: 25, quantity: 1, unit: 'LT'};
  const items = [{...work, type: 'mano_de_obra', total_price: 200}, {...supply, type: 'material', total_price: 25}];

  for (const evaluation of [false, true]) {
    it('preserves calculations and ordered payload on creation, evaluation: ' + evaluation, async () => {
      quotes.getQuoteByEvaluationId.and.returnValue(of({success: true, data: {items: []}}) as any);
      await start(evaluation ? {evaluationId: 7} : {customerId: 3});
      form.quoteForm.patchValue({delivery_time: 3, down_payment_percent: 40, special_conditions: 'Conservar'});
      form.addRow('material');
      form.addRow('labor');
      await render();
      expect(form.quoteForm.invalid).toBeTrue();
      form.materialItems.at(0).patchValue(supply);
      form.laborItems.at(0).patchValue(work);
      expect(form.materialTotal).toBe(25);
      expect(form.laborTotal).toBe(200);
      expect(form.grandTotal).toBe(225);
      expect(form.finalAmount).toBe(evaluation ? 200 : 225);
      expect(form.paymentSplit).toEqual(evaluation ? {deposit: 80, balance: 120} : {deposit: 90, balance: 135});
      form.onSubmit();
      expect(quotes.createQuote.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
        customer_id: 3, evaluation_id: evaluation ? 7 : null, items, total_amount: form.finalAmount,
        evaluation_discount: evaluation ? 25 : 0, special_conditions: 'Conservar', down_payment_percent: 40
      }));
      form.removeRow('material', 0);
      expect(form.grandTotal).toBe(200);
    });

    it('preloads without focusing and keeps revision data on edit, evaluation: ' + evaluation, async () => {
      const response = of({success: true, data: {items, customer_id: 3, quote_id: 8, version_number: 2, delivery_time: 3}});
      quotes.getQuoteById.and.returnValue(response as any);
      quotes.getQuoteByEvaluationId.and.returnValue(response as any);
      const focus = spyOn(HTMLInputElement.prototype, 'focus').and.callThrough();
      await start(evaluation ? {evaluationId: 7} : {id: 8});
      expect(focus).not.toHaveBeenCalled();
      expect(description('labor', 0).value).toBe(work.description);
      expect(description('material', 0).value).toBe(supply.description);
      form.addRow('material');
      await render();
      expect(document.activeElement).toBe(description('material', 1));
      form.materialItems.at(1).patchValue({...supply, description: 'Extra'});
      form.onSubmit();
      expect(quotes.updateQuote).toHaveBeenCalledWith(8, jasmine.objectContaining({
        version_number: 2, items: [...items, {...items[1], description: 'Extra'}]
      }));
      expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/quotes/preview', 10], {replaceUrl: true});
    });
  }
});
