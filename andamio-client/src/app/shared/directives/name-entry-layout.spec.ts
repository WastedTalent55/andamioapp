import {TestBed} from '@angular/core/testing';
import {HttpClientTestingModule, HttpTestingController} from '@angular/common/http/testing';
import {provideRouter} from '@angular/router';
import {EvaluationFormComponent} from '../../features/evaluations/evaluation-form/evaluation-form.component';

describe('Embedded name entry at responsive widths', () => {
  for (const [width, height] of [[320,568], [360,800], [390,844], [412,915], [667,375],
      [844,390], [768,1024], [1366,768], [1920,1080]]) {
    it(width + 'x' + height + ' keeps the dialog stable during focus changes', () => {
      TestBed.configureTestingModule({imports: [EvaluationFormComponent, HttpClientTestingModule],
        providers: [provideRouter([])]});
      const fixture = TestBed.createComponent(EvaluationFormComponent);
      fixture.detectChanges();
      const http = TestBed.inject(HttpTestingController);
      http.expectOne(r => r.url.endsWith('/customers')).flush({success: true, data: []});
      fixture.detectChanges();
      const component = fixture.componentInstance;
      component.openCustomerModal();
      const dialog = component.customerDialog.nativeElement;
      dialog.close();
      const frame = document.createElement('iframe');
      frame.style.border = '0';
      frame.width = String(width);
      frame.height = String(height);
      document.body.appendChild(frame);
      try {
        const doc = frame.contentDocument!;
        document.head.querySelectorAll('style').forEach(s => doc.head.appendChild(s.cloneNode(true)));
        doc.body.appendChild(fixture.nativeElement);
        dialog.showModal();
        expect(frame.contentWindow!.innerWidth).toBe(width);
        expect(frame.contentWindow!.innerHeight).toBe(height);
        const first = dialog.querySelector<HTMLInputElement>('#customer-first_name')!;
        const last = dialog.querySelector<HTMLInputElement>('#customer-last_name')!;
        first.focus();
        const initialWidth = dialog.scrollWidth;
        first.value = 'maría del carmen';
        first.dispatchEvent(new Event('input'));
        expect(doc.activeElement).toBe(first);
        last.focus();
        expect(first.value).toBe('María del Carmen');
        expect(doc.activeElement).toBe(last);
        last.value = 'DE LA CRUZ';
        last.dispatchEvent(new Event('input'));
        first.focus();
        expect(last.value).toBe('de la Cruz');
        expect(doc.activeElement).toBe(first);
        expect(dialog.scrollWidth).toBeLessThanOrEqual(initialWidth);
        expect(first.getBoundingClientRect().right).toBeLessThanOrEqual(width + 1);
        expect(first.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
        http.verify();
      } finally {
        document.body.appendChild(fixture.nativeElement);
        frame.remove();
      }
    });
  }
});
