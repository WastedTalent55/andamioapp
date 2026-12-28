import {capitalizeName, NameProfile, PersonContext} from './name-capitalization';

describe('Name capitalization', () => {
  const cases: [NameProfile, string, string, PersonContext?][] = [
    ['person', '  juan   carlos pérez  ', 'Juan Carlos Pérez'],
    ['person', 'MARÍA GARCÍA', 'María García'],
    ['person', 'diego de la cruz', 'Diego de la Cruz'],
    ['person', 'josé del río', 'José del Río'],
    ['person', 'DE LA CRUZ', 'de la Cruz', 'surname'],
    ['person', 'DEL RÍO', 'del Río', 'surname'],
    ['person', 'iñaki agüero', 'Iñaki Agüero'],
    ['person', 'maría-josé o’neill', 'María-José O’Neill'],
    ['person', 'jUaN mARÍA', 'Juan María', 'given'],
    ['person', 'ANA SOL LUZ', 'Ana Sol Luz'],
    ['person', '   ', ''],
    ['person', '', ''],
    ['person', 'jóse', 'Jóse'],
    ['business', ' servicios integrales de méxico ', 'Servicios Integrales de México'],
    ['business', 'iPhone YouTube OpenAI serviMax eBay', 'iPhone YouTube OpenAI serviMax eBay'],
    ['business', "McDonald's", "McDonald's"],
    ['business', 'BBVA  3M', 'BBVA  3M'],
    ['business', 'ANA SOL LUZ', 'ANA SOL LUZ'],
    ['business', 'CASA ABC', 'Casa ABC'],
    ['person', 'XQRT', 'XQRT'],
    ['project', 'equipo HVAC CPVC 10 cm', 'Equipo HVAC CPVC 10 cm'],
    ['address', 'calle luna número 4B puerta azul', 'Calle Luna número 4B puerta azul'],
    ['address', 'avenida sur sin número', 'Avenida Sur sin número'],
    ['address', 'calle REAL, colonia del valle, CP 03100', 'Calle Real, Colonia del Valle, CP 03100'],
    ['address', '   ', ''],
    ['business', 'XQRT', 'XQRT'],
    ['business', 'firma S.A. de C.V.', 'Firma S.A. de C.V.'],
    ['business', 'S. de R.L. S.A.S. A.C.', 'S. de R.L. S.A.S. A.C.'],
    ['project', 'instalación de aire acondicionado', 'Instalación de Aire Acondicionado'],
    ['project', ' equipo  PVC 20 mm 4 kW — Folio abc-99 ', 'Equipo  PVC 20 mm 4 kW — Folio abc-99'],
    ['project', 'obra folio abc', 'Obra Folio abc'],
    ['address', 'avenida de los insurgentes', 'Avenida de los Insurgentes'],
    ['address', 'colonia del valle', 'Colonia del Valle'],
    ['address', 'calle 5 de mayo', 'Calle 5 de Mayo'],
    ['address', 'calle sol 3B,  colonia del valle, CDMX', 'Calle Sol 3B,  Colonia del Valle, CDMX'],
    ['address', 'calle real  MZ 12 LT 8 S/N KM 5.5 C.P. 03100 Int. 4A', 'Calle Real  MZ 12 LT 8 S/N KM 5.5 C.P. 03100 Int. 4A'],
    ['address', 'calle luna frente al parque', 'Calle Luna frente al parque'],
    ['address', 'av. norte  4B, casa azul', 'av. norte  4B, casa azul'],
    ['address', 'Sin dirección física', 'Sin dirección física']
  ];
  for (const [profile, value, expected, context] of cases) {
    it(profile + ' preserves meaning and is idempotent for "' + value + '"', () => {
      const result = capitalizeName(value, profile, context);
      expect(result).toBe(expected);
      expect(capitalizeName(result, profile, context)).toBe(result);
    });
  }
  it('preserves optional values', () => {
    expect(capitalizeName(null, 'person')).toBeNull();
    expect(capitalizeName(undefined, 'person')).toBeUndefined();
  });
});
