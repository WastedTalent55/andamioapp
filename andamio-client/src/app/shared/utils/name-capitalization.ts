export type NameProfile = 'person' | 'business' | 'project' | 'address';
export type PersonContext = 'given' | 'full' | 'surname';

const connectors = new Set('de del el la los las y e o u a al en con para por sin'.split(' '));
const acronyms = new Set('BBVA IBM UNAM CDMX CFE PVC LED ABC HVAC CPVC'.split(' '));
const units = new Set('mm cm km kg kW kWh mL ml m ft in bar psi Hz V W A'.split(' '));
const qualifiers = new Set([
  'mz', 'lt', 'int', 'ext', 'km', 'cp', 'c.p', 's/n', 'cdmx', 'edif', 'ref', 'entre',
  'frente', 'junto', 'esquina', 'referencia', 'interior', 'exterior', 'casa', 'lote',
  'manzana', 'portón', 'puerta', 'entrada', 'edificio', 'piso', 'depto', 'departamento',
  'local', 'color', 'atrás', 'detrás', 'cerca', 'núm', 'número', 'no', 'esq', 'col', 'colonia'
]);
const lower = (word: string) => word.toLocaleLowerCase('es');
const upper = (word: string) => word.toLocaleUpperCase('es');

function title(word: string): string {
  return lower(word).replace(/(^|[-'’])\p{L}/gu, upper);
}

function words(text: string, profile: NameProfile, surname = false): string {
  let first = !surname;
  let protectedNext = false;
  return text.replace(/[^\s,;:()]+/gu, token => {
    const initial = first;
    first = false;
    const key = lower(token);
    const reference = protectedNext;
    protectedNext = profile === 'project' && /^(folio|id|ref\.?|modelo|serie)$/i.test(token);
    if (profile === 'project' && units.has(token)) return token;
    if (reference || !/^[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*$/u.test(token)) return token;
    if (!initial && connectors.has(key)) return key;
    if (acronyms.has(token) || /^[B-DF-HJ-NP-TV-Z]{2,}$/.test(token)) return token;

    // Preserve mixed commercial spellings and unknown capitals in technical contexts.
    if (profile !== 'person' && token !== key) {
      if (token !== upper(token)) return token;
      if (/^[A-Z]{2,3}$/.test(token)) return token;
    }
    if (profile === 'person' && token !== upper(token) &&
        (/^\p{Ll}+\p{Lu}\p{Ll}+$/u.test(token) || /^\p{Lu}\p{Ll}+\p{Lu}/u.test(token))) return token;
    return title(token);
  });
}

// Only touch explicitly labelled segments. Stop at numbers and known address qualifiers.
function address(text: string): string {
  return text.replace(/(^|,)([ \t]*)((?:calle|avenida|colonia) +[^,\n]+)/giu,
    (original, separator, spaces, segment: string) => {
      let name = segment;
      for (const part of segment.matchAll(/ +([^ ]+)/gu)) {
        const key = lower(part[1]).replace(/[.:]$/, '');
        const suffix = segment.slice(part.index!);
        if (qualifiers.has(key) || /^ +(?:al lado|a un lado|sin número)\b/iu.test(suffix) ||
            (/^[#\d]/.test(key) && !/^ +\d+ +de +/iu.test(suffix))) {
          name = segment.slice(0, part.index);
          break;
        }
      }
      if (!/^\p{L}+ +(?:\d+ +de +)?[\p{L}\p{M} '’-]+$/iu.test(name)) return original;
      return separator + spaces + words(name, 'address') + segment.slice(name.length);
    });
}

export function capitalizeName(value: string, profile: NameProfile, context?: PersonContext): string;
export function capitalizeName(value: null | undefined, profile: NameProfile): null | undefined;
export function capitalizeName(value: string | null | undefined, profile: NameProfile, context?: PersonContext) {
  if (!value) return value;
  if (profile === 'address') return value.trim() ? address(value) : '';
  const text = profile === 'person' ? value.trim().replace(/\s+/gu, ' ') : value.trim();
  return words(text, profile, context === 'surname');
}
