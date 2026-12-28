import {Directive, ElementRef, forwardRef, inject, Input, Renderer2} from '@angular/core';
import {ControlValueAccessor, NG_VALUE_ACCESSOR} from '@angular/forms';
import {capitalizeName, NameProfile, PersonContext} from '../utils/name-capitalization';

@Directive({
  selector: 'input[capitalizeOnBlur]',
  standalone: true,
  providers: [{provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CapitalizeOnBlurDirective), multi: true}],
  host: {
    '(input)': 'input()',
    '(blur)': 'blur()',
    '(compositionstart)': 'composing = true',
    '(compositionend)': 'composing = false; input()'
  }
})
export class CapitalizeOnBlurDirective implements ControlValueAccessor {
  @Input({required: true}) capitalizeOnBlur!: NameProfile;
  @Input() personContext: PersonContext = 'full';
  private readonly field = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);
  private initial = '';
  private previous?: string;
  private pending = false;
  composing = false;
  private change: (value: string) => void = () => {};
  private touch: () => void = () => {};

  registerOnChange(fn: (value: string) => void) { this.change = fn; }
  registerOnTouched(fn: () => void) { this.touch = fn; }
  setDisabledState(disabled: boolean) { this.renderer.setProperty(this.field, 'disabled', disabled); }

  // Angular writes here for preload, reset and programmatic changes, never for view edits.
  writeValue(value: string | null) {
    this.initial = value ?? '';
    this.previous = undefined;
    this.pending = this.composing = false;
    this.renderer.setProperty(this.field, 'value', this.initial);
  }

  input() {
    if (this.composing) return;
    // Clearing the field starts a new entry, even if the same letters are typed again.
    // Keep the preload baseline so restoring the original still bypasses formatting.
    if (!this.field.value.trim()) this.previous = undefined;
    this.pending = true;
    this.change(this.field.value);
  }

  blur() {
    this.finish();
    this.touch();
  }

  finish(): boolean {
    if (this.composing) return false;
    if (!this.pending || this.field.disabled) return true;
    this.pending = false;
    const value = this.field.value;
    if (value === this.initial) {
      this.previous = undefined;
      return true;
    }
    const custom = this.previous !== undefined &&
      value.toLocaleLowerCase('es') === this.previous.toLocaleLowerCase('es');
    const result = custom ? value : capitalizeName(value, this.capitalizeOnBlur, this.personContext);
    this.previous = result;
    if (result !== value) {
      this.renderer.setProperty(this.field, 'value', result);
      this.change(result);
    }
    return true;
  }
}
